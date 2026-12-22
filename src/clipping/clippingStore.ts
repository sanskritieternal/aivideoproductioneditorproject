/**
 * The work behind the AI Clipping page. It lives outside the page, so a run goes on when the user opens another page, and it takes everything it
 * needs from outside (the services, the desktop bridge), so the tests run it with stand-ins.
 */
import { DEFAULT_CLIP_SETTINGS, clipClock, type ClipSettings, type ClipWord, type VideoClip } from './clipTypes.ts';
import { cleanDraft, cleanSettings, type ClippingDraft, type ClippingSummary, type ClipSource } from './clipDraft.ts';
import { exportKey, jobForClip, type ClipJob } from './clipExport.ts';
import { PICTURES_PER_REQUEST, buildSpeakerPrompt, cropSize, parseSpeakerReply, setCropPoint, setShotCrop, shotsInClip, shotsWithoutCrop, type ClipShot } from './cropPath.ts';
import { placeToClip, searchTranscript, type FoundPlace } from './findMoment.ts';
import { buildClips, buildFindPrompt, buildMomentsPrompt, parseMoments, placeMoment, planWindows, resnapClips, setClipWords, sortClips, trimClip, type Limits, type Material, type ProposedMoment, type TrimMove } from './moments.ts';
import { buildSentences, type Sentence } from './sentences.ts';
import { joinParts, planParts, wordsOfPart } from './transcriptParts.ts';

export type Picture = { base64: string; mimeType: string };
export type Busy = null | 'finding' | 'searching' | 'speaker' | 'exporting';

export type ClippingDeps = {
  audioPart: (part: { filePath: string; start: number; seconds: number }) => Promise<Picture>;
  transcribe: (audio: Picture & { durationSeconds: number }) => Promise<{ transcript: string; words: ClipWord[]; languageCode?: string; provider: string; modelId: string }>;
  /** How many parts may be transcribed at once. */
  transcribeAtOnce: () => number;
  askText: (prompt: string) => Promise<string>;
  readPictures: (prompt: string, pictures: Picture[]) => Promise<string>;
  extractFrames: (filePath: string, times: number[], maxWidth: number) => Promise<Array<Picture & { time: number }>>;
  detectCuts: (filePath: string, jobId: string) => Promise<number[]>;
  cancelCuts: (jobId: string) => void;
  chooseFolder: () => Promise<string | null>;
  exportClip: (payload: { jobId: string; filePath: string; folder: string; name: string; job: ClipJob }, onProgress: (fraction: number) => void) => Promise<{ path: string; seconds: number }>;
  cancelExport: (jobId: string) => void;
  drafts: { list: () => Promise<ClippingSummary[]>; save: (draft: ClippingDraft) => Promise<void>; read: (id: string) => Promise<ClippingDraft | null>; remove: (id: string) => Promise<void> };
  /** Called before every request that can cost money. Throws when the spending limit is reached. */
  spend: (what: 'transcription' | 'text' | 'pictures') => void;
  /** One entry in the Activity panel, for the whole run. */
  startTask: (input: { label: string; kind: 'analysis' | 'export'; cancel: () => void }) => { update: (patch: { progress?: number; message?: string }) => void; complete: (message?: string) => void; fail: (error: unknown) => void; cancel: () => void };
  newId: () => string;
};

export type ClippingState = {
  id: string;
  source: ClipSource | null;
  settings: ClipSettings;
  parts: Array<ClipWord[] | null>;
  estimatedParts: number[];
  heardBy: string;
  languages: string[];
  cuts: number[] | null;
  proposals: Array<ProposedMoment[] | null>;
  proposalsFor: string;
  clips: VideoClip[];
  selectedId: string;
  busy: Busy;
  stopping: boolean;
  /** What runs now, in words, and how far it is (0 to 1). */
  step: string;
  progress: number;
  error: string;
  notice: string;
  query: string;
  found: FoundPlace[] | null;
  /** One small picture for each clip, for the grid. Not saved: it is made again for free. */
  pictures: Record<string, string>;
  folder: string;
  saved: ClippingSummary[];
  saveProblem: string;
};

const empty = (): ClippingState => ({
  id: '', source: null, settings: DEFAULT_CLIP_SETTINGS, parts: [], estimatedParts: [], heardBy: '', languages: [], cuts: null, proposals: [], proposalsFor: '', clips: [],
  selectedId: '', busy: null, stopping: false, step: '', progress: 0, error: '', notice: '', query: '', found: null, pictures: {}, folder: '', saved: [], saveProblem: '',
});

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).replace(/\s+/g, ' ').trim().slice(0, 300) || 'It did not work.';
const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
/** A part with only music or silence is an answer, not a failure. */
const isNoSpeech = (error: unknown): boolean => /no speech was found|returned no spoken words|heard no words/i.test(messageOf(error));

export const askKey = (settings: ClipSettings): string => JSON.stringify([settings.wish.trim(), settings.minSeconds, settings.maxSeconds]);
export const limitsOf = (settings: ClipSettings): Limits => ({ minSeconds: settings.minSeconds, maxSeconds: settings.maxSeconds });

export type Derived = { words: ClipWord[]; sentences: Sentence[]; material: Material; partsDone: number; partsTotal: number; complete: boolean };

/** Runs `work` on every item, `atOnce` at a time. The first failure stops new ones from starting and is thrown when the running ones have ended. */
const pool = async <T>(items: T[], atOnce: number, stopped: () => boolean, work: (item: T) => Promise<void>): Promise<void> => {
  let next = 0;
  let failure: unknown;
  const worker = async () => {
    while (next < items.length && failure === undefined && !stopped()) {
      const item = items[next++];
      try { await work(item); } catch (error) { failure ??= error ?? new Error('It did not work.'); }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(atOnce, items.length)) }, worker));
  if (failure !== undefined) throw failure;
};

class Stopped extends Error {}

export const createClippingStore = (deps: ClippingDeps, options: { saveDelayMs?: number } = {}) => {
  let state = empty();
  const listeners = new Set<() => void>();
  let signal = { aborted: false };
  let cutJob = '';
  let exportJob = '';
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let saving: Promise<void> = Promise.resolve();
  let started = false;

  const emit = () => listeners.forEach((listener) => listener());
  const KEPT: Array<keyof ClippingState> = ['settings', 'parts', 'estimatedParts', 'heardBy', 'languages', 'cuts', 'proposals', 'proposalsFor', 'clips'];
  const set = (patch: Partial<ClippingState>) => {
    const changed = KEPT.some((key) => key in patch && patch[key] !== state[key]);
    state = { ...state, ...patch };
    if (changed && state.source) saveSoon();
    emit();
  };

  // ------------------------------------------------------------------ what follows from the transcript
  let derivedFrom: unknown[] = [];
  let derived: Derived = { words: [], sentences: [], material: { words: [], sentences: [], cuts: [], duration: 0 }, partsDone: 0, partsTotal: 0, complete: false };
  const derive = (): Derived => {
    const from = [state.parts, state.cuts, state.source];
    if (from.every((value, i) => value === derivedFrom[i])) return derived;
    const duration = state.source?.duration ?? 0;
    const plan = planParts(duration);
    const sameWords = state.parts === derivedFrom[0] && state.source === derivedFrom[2];
    const words = sameWords ? derived.words : joinParts(plan, state.parts.map((part) => part ?? undefined), duration || Infinity);
    const sentences = sameWords ? derived.sentences : buildSentences(words);
    const partsDone = plan.filter((part) => state.parts[part.index]).length;
    derivedFrom = from;
    derived = { words, sentences, material: { words, sentences, cuts: state.cuts ?? [], duration }, partsDone, partsTotal: plan.length, complete: plan.length > 0 && partsDone === plan.length };
    return derived;
  };

  // ------------------------------------------------------------------ saved work
  const draftOf = (): ClippingDraft | null => (state.source ? {
    version: 1, id: state.id, savedAt: 0, source: state.source, settings: state.settings, parts: state.parts, estimatedParts: state.estimatedParts, heardBy: state.heardBy,
    languages: state.languages, cuts: state.cuts, proposals: state.proposals, proposalsFor: state.proposalsFor, clips: state.clips,
  } : null);
  const saveNow = (): Promise<void> => {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    const draft = draftOf();
    // Nothing is worth keeping before the first answer.
    if (!draft || (!draft.parts.some(Boolean) && !draft.clips.length)) return saving;
    saving = saving.then(async () => {
      try {
        await deps.drafts.save(draft);
        const saved = await deps.drafts.list();
        state = { ...state, saved, saveProblem: '' };
      } catch (error) { state = { ...state, saveProblem: `Your work could not be saved: ${messageOf(error)}` }; }
      emit();
    });
    return saving;
  };
  const saveSoon = () => { if (saveTimer) clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = null; void saveNow(); }, options.saveDelayMs ?? 700); };

  const load = (draft: ClippingDraft) => {
    const clean = cleanDraft(draft);
    if (!clean) throw new Error('That saved work cannot be read.');
    state = { ...empty(), saved: state.saved, folder: state.folder, id: clean.id, source: clean.source, settings: clean.settings, parts: clean.parts, estimatedParts: clean.estimatedParts, heardBy: clean.heardBy, languages: clean.languages, cuts: clean.cuts, proposals: clean.proposals, proposalsFor: clean.proposalsFor, clips: clean.clips };
    const { words } = derive();
    state = { ...state, clips: sortClips(state.clips.filter((clip) => clip.last < words.length)) };
    state = { ...state, selectedId: state.clips[0]?.id ?? '' };
    emit();
    void makePictures();
  };

  // ------------------------------------------------------------------ helpers of the steps
  const patchClip = (id: string, patch: (clip: VideoClip) => VideoClip) => set({ clips: state.clips.map((clip) => (clip.id === id ? patch(clip) : clip)) });
  const clipOf = (id: string): VideoClip => {
    const clip = state.clips.find((entry) => entry.id === id);
    if (!clip) throw new Error('That clip is not in the list any more.');
    return clip;
  };
  const needSource = (): ClipSource => { if (!state.source) throw new Error('Choose a video first.'); return state.source; };

  const makePictures = async () => {
    const source = state.source;
    if (!source || state.settings.timesOnly) return;
    const todo = state.clips.filter((clip) => !state.pictures[clip.id]).map((clip) => ({ id: clip.id, time: Math.min(clip.end - 0.1, clip.start + 1) }));
    for (let i = 0; i < todo.length; i += 6) {
      const batch = todo.slice(i, i + 6);
      try {
        const frames = await deps.extractFrames(source.path, batch.map((entry) => entry.time), 640);
        if (state.source !== source) return;
        const made: Record<string, string> = {};
        for (const entry of batch) { const frame = frames.find((item) => item.time === entry.time); if (frame) made[entry.id] = `data:${frame.mimeType};base64,${frame.base64}`; }
        set({ pictures: { ...state.pictures, ...made } });
      } catch { return; /* the grid shows the shape without a picture */ }
    }
  };

  /** One run at a time. Shows it on the page and in the Activity panel, and turns a stop or an error into a sentence. */
  const run = async (busy: Exclude<Busy, null>, label: string, kind: 'analysis' | 'export', work: (report: (step: string, progress: number) => void) => Promise<string>): Promise<boolean> => {
    if (state.busy) throw new Error('Something is still running here. Wait for it, or press Stop.');
    signal = { aborted: false };
    const mine = signal;
    const task = deps.startTask({ label, kind, cancel: () => { if (signal === mine) stop(); } });
    set({ busy, stopping: false, step: '', progress: 0, error: '', notice: '' });
    try {
      const notice = await work((step, progress) => { set({ step, progress }); task.update({ message: step, progress }); });
      set({ busy: null, stopping: false, step: '', progress: 0, notice });
      task.complete(notice);
      return true;
    } catch (error) {
      if (error instanceof Stopped || mine.aborted) { set({ busy: null, stopping: false, step: '', progress: 0, notice: 'Stopped. What was finished is kept.' }); task.cancel(); } else { set({ busy: null, stopping: false, step: '', progress: 0, error: messageOf(error) }); task.fail(error); }
      return false;
    } finally { void saveNow(); }
  };
  const checkStop = () => { if (signal.aborted) throw new Stopped(); };

  const stop = () => {
    if (!state.busy) return;
    signal.aborted = true;
    if (cutJob) deps.cancelCuts(cutJob);
    if (exportJob) deps.cancelExport(exportJob);
    set({ stopping: true });
  };

  const hearAll = async (report: (done: number, total: number) => void) => {
    const source = needSource();
    const plan = planParts(source.duration);
    const todo = plan.filter((part) => !state.parts[part.index]);
    report(plan.length - todo.length, plan.length);
    await pool(todo, deps.transcribeAtOnce(), () => signal.aborted, async (part) => {
      const audio = await deps.audioPart({ filePath: source.path, start: part.start, seconds: part.seconds });
      if (signal.aborted) return;
      deps.spend('transcription');
      let words: ClipWord[] = [];
      let estimated = false;
      let heardBy = state.heardBy;
      let language = '';
      try {
        const answer = await deps.transcribe({ ...audio, durationSeconds: part.seconds });
        ({ words, estimated } = wordsOfPart(answer, part.seconds));
        heardBy = answer.modelId;
        language = answer.languageCode ?? '';
      } catch (error) {
        if (!isNoSpeech(error)) throw new Error(`The sound from ${clipClock(part.start)} could not be turned into words: ${messageOf(error)}`);
      }
      // The answer is kept even after Stop: it was paid for.
      const parts = plan.map((entry) => (entry.index === part.index ? words : state.parts[entry.index] ?? null));
      set({
        parts, heardBy,
        estimatedParts: estimated ? [...state.estimatedParts.filter((index) => index !== part.index), part.index] : state.estimatedParts.filter((index) => index !== part.index),
        languages: language && !state.languages.includes(language) ? [...state.languages, language] : state.languages,
      });
      report(parts.filter(Boolean).length, plan.length);
    });
    checkStop();
  };

  /** Finds the cuts once. A video whose cuts cannot be found still gives clips; the crop is then one position for the whole clip. */
  const findCuts = async (): Promise<string> => {
    if (state.cuts) return '';
    const source = needSource();
    cutJob = `clipping-cuts-${deps.newId()}`;
    try { const cuts = await deps.detectCuts(source.path, cutJob); if (!signal.aborted) set({ cuts }); return ''; } catch (error) { return signal.aborted ? '' : ` The cuts of the picture could not be found (${messageOf(error)}).`; } finally { cutJob = ''; }
  };

  const worked = (clip: VideoClip): boolean => clip.status === 'approved' || Boolean(clip.edited) || Boolean(clip.exported) || clip.origin === 'search' || clip.crop.some((point) => point.source === 'manual');

  const rank = (): { added: number; dropped: string } => {
    const { material } = derive();
    const keep = state.clips.filter(worked);
    const built = buildClips(state.proposals.flatMap((entry) => entry ?? []), material, { ...limitsOf(state.settings), count: state.settings.count, keep });
    const previous = new Map(state.clips.map((clip) => [clip.id, clip]));
    const clips = sortClips([...keep, ...built.clips.map((clip) => ({ ...clip, status: previous.get(clip.id)?.status ?? clip.status, crop: previous.get(clip.id)?.crop ?? clip.crop }))]);
    set({ clips, selectedId: clips.some((clip) => clip.id === state.selectedId) ? state.selectedId : clips[0]?.id ?? '' });
    const { unmatched, length } = built.dropped;
    return { added: built.clips.length, dropped: unmatched + length ? ` ${plural(unmatched + length, 'proposal')} did not fit the transcript or the length and ${unmatched + length === 1 ? 'was' : 'were'} left out.` : '' };
  };

  const actions = {
    /** Lists the saved work, and opens the newest one when nothing is open yet. */
    start: async () => {
      if (started) return;
      started = true;
      try {
        const saved = await deps.drafts.list();
        set({ saved });
        if (saved[0] && !state.source) { const draft = await deps.drafts.read(saved[0].id); if (draft && !state.source) load(draft); }
      } catch (error) { set({ saveProblem: `The saved work could not be read: ${messageOf(error)}` }); }
    },
    /** Opens a video. Saved work on the same file is opened again, so nothing is paid for twice. */
    openSource: async (source: ClipSource) => {
      if (state.busy) throw new Error('Something is still running here. Wait for it, or press Stop.');
      if (source.duration < state.settings.minSeconds) throw new Error(`The video must be at least ${state.settings.minSeconds} s long.`);
      await saveNow();
      const known = state.saved.find((entry) => entry.path === source.path && entry.size === source.size);
      const draft = known ? await deps.drafts.read(known.id) : null;
      if (draft) { load(draft); set({ notice: 'Your saved work on this video is open again.' }); return; }
      state = { ...empty(), saved: state.saved, folder: state.folder, settings: { ...state.settings, wish: '' }, id: deps.newId(), source };
      emit();
    },
    openSaved: async (id: string) => {
      if (state.busy) throw new Error('Something is still running here. Wait for it, or press Stop.');
      await saveNow();
      const draft = await deps.drafts.read(id);
      if (!draft) { set({ saved: await deps.drafts.list(), error: 'That saved work is not there any more.' }); return; }
      load(draft);
    },
    removeSaved: async (id: string) => {
      if (state.busy) throw new Error('Something is still running here. Wait for it, or press Stop.');
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      await saving;
      await deps.drafts.remove(id);
      const saved = await deps.drafts.list();
      if (state.id === id) { state = { ...empty(), saved, folder: state.folder }; emit(); } else set({ saved });
    },
    close: async () => {
      if (state.busy) throw new Error('Something is still running here. Wait for it, or press Stop.');
      await saveNow();
      state = { ...empty(), saved: state.saved, folder: state.folder, settings: { ...state.settings, wish: '' } };
      emit();
    },
    setSettings: (patch: Partial<ClipSettings>) => { set({ settings: cleanSettings({ ...state.settings, ...patch }) }); if (patch.timesOnly === false) void makePictures(); },
    /** The player knows the picture as it is shown. A phone video that is stored on its side has other numbers in the file. */
    setPictureSize: (width: number, height: number) => {
      const source = state.source;
      if (!source || !(width > 0 && height > 0) || Math.abs((source.width / source.height) / (width / height) - 1) < 0.02) return;
      set({ source: { ...source, width, height } });
    },
    select: (id: string) => set({ selectedId: id }),
    stop,

    /** The whole way from the video to the list: words, cuts, moments. A run that was stopped or failed goes on with what is missing. */
    find: () => run('finding', 'AI clipping: find moments', 'analysis', async (report) => {
      const source = needSource();
      const { timesOnly } = state.settings;
      const share = timesOnly ? 0.8 : 0.75;
      const cutting = timesOnly ? Promise.resolve('') : findCuts();
      let cutNote = '';
      try {
        await hearAll((done, total) => report(done < total ? `Listening: part ${Math.min(total, done + 1)} of ${total}` : 'Looking for the cuts of the picture', (done / total) * share));
      } catch (error) { if (cutJob) deps.cancelCuts(cutJob); await cutting; throw error; }
      cutNote = await cutting;
      checkStop();
      const { sentences } = derive();
      if (!sentences.length) throw new Error('No speech was heard in this video, so there are no moments to choose from.');
      const windows = planWindows(sentences);
      const key = askKey(state.settings);
      // The same wish again, and everything answered: the user wants other ideas, so all windows are asked again.
      const fresh = state.proposalsFor !== key || (state.proposals.length === windows.length && state.proposals.every(Boolean));
      if (fresh) set({ proposals: windows.map(() => null), proposalsFor: key });
      const perWindow = Math.min(12, Math.max(3, Math.ceil((state.settings.count * 1.5) / windows.length)));
      for (const window of windows) {
        if (state.proposals[window.index]) continue;
        checkStop();
        report(`Choosing moments: ${window.index + 1} of ${windows.length}`, share + (1 - share) * (window.index / windows.length));
        deps.spend('text');
        const reply = await deps.askText(buildMomentsPrompt(window, { wish: state.settings.wish, count: perWindow, ...limitsOf(state.settings), short: timesOnly }));
        const moments = parseMoments(reply);
        set({ proposals: windows.map((entry) => (entry.index === window.index ? moments : state.proposals[entry.index] ?? null)) });
      }
      checkStop();
      const result = rank();
      if (source === state.source) void makePictures();
      if (!state.clips.length) return `No moment of ${state.settings.minSeconds} to ${state.settings.maxSeconds} s was found.${result.dropped} Try another wish, or search for a moment yourself.${cutNote}`;
      const guessed = state.estimatedParts.length ? ` The service gave no usable word times for ${plural(state.estimatedParts.length, 'part')}, so they are estimated there: listen to the ends of those clips.` : '';
      return `${plural(result.added, 'moment')} found.${result.dropped}${guessed}${cutNote}`;
    }),

    /** Takes "times only" back: the cuts are looked for now, and the clips get their pictures. */
    addPictures: () => run('finding', 'AI clipping: find cuts', 'analysis', async (report) => {
      set({ settings: { ...state.settings, timesOnly: false } });
      report('Looking for the cuts of the picture', 0.3);
      const note = await findCuts();
      checkStop();
      set({ clips: resnapClips(state.clips, derive().material) });
      void makePictures();
      return `The clips can be cropped and exported now.${note}`;
    }),

    /** Free: looks for the words themselves. */
    search: (query: string): FoundPlace[] => {
      const { sentences } = derive();
      const found = searchTranscript(query, sentences);
      set({ query, found, error: '' });
      return found;
    },
    /** Asks the text model, which also finds a moment that is told in other words. */
    ask: async (query: string): Promise<FoundPlace[]> => {
      await run('searching', 'AI clipping: find a moment', 'analysis', async (report) => {
        const { words, sentences } = derive();
        if (!query.trim()) throw new Error('Write what happens in the moment you look for.');
        if (!sentences.length) throw new Error('Find moments first: the search needs the words of the video.');
        const windows = planWindows(sentences, 1800);
        const found: FoundPlace[] = [];
        for (const window of windows) {
          checkStop();
          report(`Searching: ${window.index + 1} of ${windows.length}`, window.index / windows.length);
          deps.spend('text');
          for (const moment of parseMoments(await deps.askText(buildFindPrompt(window, query)))) {
            const at = placeMoment(moment, words, sentences);
            if (!at || found.some((entry) => entry.first <= at.last && entry.last >= at.first)) continue;
            found.push({ ...at, start: words[at.first].start, end: words[at.last].end, text: moment.title || words.slice(at.first, at.first + 12).map((word) => word.text).join(' '), score: moment.score });
          }
        }
        found.sort((a, b) => b.score - a.score);
        set({ query, found: found.slice(0, 6) });
        return found.length ? `${plural(Math.min(6, found.length), 'place')} found.` : 'The text model found no such moment.';
      });
      return state.found ?? [];
    },
    clearFound: () => set({ found: null }),
    addFound: (place: FoundPlace): VideoClip => {
      const { material } = derive();
      const clip = placeToClip({ ...place, title: place.text.slice(0, 90) }, material, limitsOf(state.settings));
      if (!clip) throw new Error(`There is not enough speech around that place for a clip of ${state.settings.minSeconds} s.`);
      const same = state.clips.find((entry) => entry.id === clip.id);
      if (!same) set({ clips: sortClips([...state.clips, clip]) });
      set({ selectedId: clip.id });
      void makePictures();
      return same ?? clip;
    },

    setStatus: (id: string, status: VideoClip['status']) => { clipOf(id); patchClip(id, (clip) => ({ ...clip, status })); },
    setTitle: (id: string, title: string) => { clipOf(id); patchClip(id, (clip) => ({ ...clip, title: title.slice(0, 200) })); },
    setCaptions: (id: string, captions: boolean) => { clipOf(id); patchClip(id, (clip) => ({ ...clip, captions })); },
    /** Moves an end by a word or a sentence. Gives the reason when it cannot. */
    trim: (id: string, move: TrimMove): string => {
      const result = trimClip(clipOf(id), move, derive().material, limitsOf(state.settings));
      if (!result.problem) patchClip(id, () => result.clip);
      return result.problem ?? '';
    },
    setEdges: (id: string, first: number, last: number): string => {
      const result = setClipWords(clipOf(id), first, last, derive().material, limitsOf(state.settings));
      if (!result.problem) patchClip(id, () => result.clip);
      return result.problem ?? '';
    },

    shots: (id: string): ClipShot[] => shotsInClip(clipOf(id), state.cuts ?? []),
    /** One position for the shot at `time`, or a point at exactly that time, so the frame glides there. */
    setCrop: (id: string, time: number, at: { x: number; y: number }, mode: 'shot' | 'point' = 'shot') => {
      const shots = actions.shots(id);
      const shot = shots.find((entry) => time < entry.end) ?? shots[shots.length - 1];
      patchClip(id, (clip) => ({ ...clip, crop: mode === 'point' ? setCropPoint(clip.crop, shots, { time, ...at, source: 'manual' }) : setShotCrop(clip.crop, shot, at, 'manual') }));
    },
    removeCropPoint: (id: string, time: number) => patchClip(id, (clip) => ({ ...clip, crop: clip.crop.filter((point) => Math.abs(point.time - time) > 0.001) })),
    /** The shots of these clips that have no position yet. */
    openShots: (ids: string[]): number => ids.reduce((sum, id) => sum + shotsWithoutCrop(clipOf(id), state.cuts ?? []).length, 0),
    /** Sends one picture of every shot without a position to the picture model. What the user set is never changed. */
    suggestCrop: (ids: string[]) => run('speaker', 'AI clipping: find the speaker', 'analysis', async (report) => {
      const source = needSource();
      const todo = ids.flatMap((id) => shotsWithoutCrop(clipOf(id), state.cuts ?? []).map((shot) => ({ id, shot, time: Math.round(((shot.start + shot.end) / 2) * 1000) / 1000 })));
      if (!todo.length) return 'Every shot already has a position.';
      let placed = 0;
      for (let i = 0; i < todo.length; i += PICTURES_PER_REQUEST) {
        checkStop();
        report(`Looking for the speaker: shot ${i + 1} of ${todo.length}`, i / todo.length);
        const batch = todo.slice(i, i + PICTURES_PER_REQUEST);
        const frames = await deps.extractFrames(source.path, batch.map((entry) => entry.time), 640);
        const usable = batch.map((entry) => ({ entry, frame: frames.find((frame) => frame.time === entry.time) })).filter((item) => item.frame);
        if (!usable.length) throw new Error('No picture could be taken from the video for these shots.');
        checkStop();
        deps.spend('pictures');
        const places = parseSpeakerReply(await deps.readPictures(buildSpeakerPrompt(usable.length), usable.map(({ frame }) => ({ base64: frame!.base64, mimeType: frame!.mimeType }))), usable.length);
        usable.forEach(({ entry }, k) => {
          const at = places[k];
          if (!at) return;
          placed += 1;
          patchClip(entry.id, (clip) => (shotsWithoutCrop(clip, state.cuts ?? []).some((shot) => shot.start === entry.shot.start) ? { ...clip, crop: setShotCrop(clip.crop, entry.shot, at, 'suggested') } : clip));
        });
      }
      return `${placed} of ${plural(todo.length, 'shot')} got a position. Check them, and drag the frame where it is wrong.`;
    }),

    /** The file of a clip is still the clip as it is now. */
    isExported: (clip: VideoClip): boolean => Boolean(clip.exported) && clip.exported!.key === exportKey(jobForClip(clip, derive().words, state.cuts ?? [], state.settings)),
    chooseFolder: async (): Promise<string> => { const folder = await deps.chooseFolder(); if (folder) set({ folder }); return folder ?? ''; },
    /** Writes the clips as MP4 files, best first. A file that is already there is never replaced. */
    exportClips: async (ids: string[]): Promise<VideoClip[]> => {
      if (state.busy) throw new Error('Something is still running here. Wait for it, or press Stop.');
      const source = needSource();
      const wanted = state.clips.filter((clip) => ids.includes(clip.id));
      if (!wanted.length) throw new Error('Approve a clip first.');
      const folder = state.folder || await actions.chooseFolder();
      if (!folder) return [];
      const done: VideoClip[] = [];
      await run('exporting', `AI clipping: export ${plural(wanted.length, 'clip')}`, 'export', async (report) => {
        const failed: string[] = [];
        for (const [i, clip] of wanted.entries()) {
          checkStop();
          if (actions.isExported(clip)) { done.push(clip); continue; }
          const step = `Exporting ${i + 1} of ${wanted.length}: ${clip.title}`;
          report(step, i / wanted.length);
          const job = jobForClip(clip, derive().words, state.cuts ?? [], state.settings);
          exportJob = `clipping-${deps.newId()}`;
          try {
            const place = String(i + 1).padStart(2, '0');
            const file = await deps.exportClip({ jobId: exportJob, filePath: source.path, folder, name: `${source.name.replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 40)} ${place} ${clip.title.slice(0, 40)}`, job }, (fraction) => report(step, (i + fraction) / wanted.length));
            const exported = { ...file, key: exportKey(job) };
            patchClip(clip.id, (entry) => ({ ...entry, exported }));
            done.push({ ...clip, exported });
          } catch (error) {
            if (signal.aborted) throw new Stopped();
            failed.push(`${clip.title}: ${messageOf(error)}`);
          } finally { exportJob = ''; }
        }
        if (failed.length) throw new Error(`${plural(failed.length, 'clip')} could not be exported. ${failed[0]}`);
        return `${plural(done.length, 'clip')} saved in ${folder}.`;
      });
      return done;
    },
  };

  return {
    getState: (): ClippingState => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    derive,
    actions,
    saveNow,
    cropAxis: () => (state.source ? cropSize(state.source.width, state.source.height, state.settings.shape).axis : 'none'),
  };
};

export type ClippingStore = ReturnType<typeof createClippingStore>;
