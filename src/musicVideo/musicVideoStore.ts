/**
 * The work behind the Music Video page. It lives outside the page, because making shots opens the Project page, and because agents use it too. All it
 * needs comes from outside, so the tests run it with stand-ins.
 */
import type { StudioToolContext } from '../mcp/toolModules.ts';
import { freeTrack } from '../multicam/switches.ts';
import { upsertShots } from '../services/projectAgentTools.ts';
import type { MediaItem, ReferenceItem, ShotPrompt, TimelineTrack } from '../types';
import { guessLines, linesFromFile, linesFromHeard, lyricClips, readLyrics, setLineTime, tapLine, type LyricLine } from './lyrics.ts';
import { SHOTS_PER_REQUEST, buildShotPrompt, clock, cutShots, joinShot, parseShotReply, sectionAt, splitShot, videoClips, type MusicShot, type Pace, type ShotFile } from './shotPlan.ts';
import { analyseSong, joinWithNext, splitSection, type SongAnalysis, type SongSection } from './songSections.ts';

export type MusicStudio = { context: StudioToolContext; tools: Record<string, (args: any) => Promise<unknown>> };
export type MusicBusy = null | 'song' | 'lyrics' | 'plan' | 'pictures' | 'videos' | 'timeline';
export type ShotModel = { label: string; kind: 'image' | 'video' };

export type MusicVideoDeps = {
  decode: (media: MediaItem) => Promise<{ channels: Float32Array[]; sampleRate: number }>;
  /** Turns the sung words into timed words, with the service of the app and the spending limits. */
  hear: (media: MediaItem, seconds: number, onStatus: (text: string) => void) => Promise<{ words: LyricLine['words']; estimated: boolean }>;
  /** One request to the text model of Settings, with the spending limits. */
  ask: (prompt: string) => Promise<string>;
  /** Why this many paid shots may not start now. Empty when they may. */
  spendProblem: (items: number, provider: string) => string;
  videoSeconds: (url: string) => Promise<number>;
  titleMedia: (name: string, seconds: number) => MediaItem;
  startTask: (label: string, cancel: () => void) => { update: (patch: { progress?: number; message?: string }) => void; complete: (message?: string) => void; fail: (error: unknown) => void };
  drafts: { read: (project?: string) => string | null; write: (text: string, project?: string) => void };
  /** Which project is open. */
  project?: () => string;
  fps: () => number;
  newId: () => string;
};

export type MusicVideoState = {
  songId: string;
  songName: string;
  lyrics: string;
  wish: string;
  pace: Pace;
  analysis: SongAnalysis | null;
  sections: SongSection[];
  lines: LyricLine[];
  /** How many of the written words were found in the song. */
  heard: { matched: number; total: number } | null;
  shots: MusicShot[];
  busy: MusicBusy;
  stopping: boolean;
  step: string;
  progress: number;
  error: string;
  notice: string;
};

const empty = (): MusicVideoState => ({ songId: '', songName: '', lyrics: '', wish: '', pace: 'normal', analysis: null, sections: [], lines: [], heard: null, shots: [], busy: null, stopping: false, step: '', progress: 0, error: '', notice: '' });
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 400) || 'It did not work.';
const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;
/** After this many failures one after another the rest is not tried: the cause is most likely the same. */
const FAILURES_IN_A_ROW = 2;

export const createMusicVideoStore = (deps: MusicVideoDeps) => {
  let state = empty();
  let restored = false;
  // The plan belongs to one project: its draft is kept under that project (audit F-0232).
  const openProject = () => deps.project?.() ?? '';
  let loadedFor = openProject();
  const listeners = new Set<() => void>();
  const set = (patch: Partial<MusicVideoState>) => {
    state = { ...state, ...patch };
    if (state.songId && !('progress' in patch)) {
      const { busy: _b, stopping: _s, step: _t, progress: _p, error: _e, notice: _n, ...draft } = state;
      try { deps.drafts.write(JSON.stringify(draft), loadedFor); } catch { /* no room in the store: the work goes on, it is only not kept after a restart */ }
    }
    listeners.forEach((listener) => listener());
  };
  const songOf = (studio: MusicStudio): MediaItem => {
    const song = studio.context.getState().mediaItems.find((item) => item.id === state.songId);
    if (!song) throw new Error('The song is not in the Media Bin of this project. Choose it again.');
    return song;
  };
  const projectShots = (studio: MusicStudio): ShotPrompt[] => (studio.context.getState().extras.shotPrompts as ShotPrompt[] | undefined) ?? [];
  const cast = (studio: MusicStudio): string[] => ((studio.context.getState().extras.references as ReferenceItem[] | undefined) ?? []).filter((ref) => ref.type === 'character' && ref.name).map((ref) => ref.name);
  /** The storyboard shot of a planned shot, only when it is really that one. */
  const boardShot = (studio: MusicStudio, shot: MusicShot): ShotPrompt | undefined => (shot.shot === undefined ? undefined : projectShots(studio).find((entry) => entry.shot === shot.shot && entry.shotLabel === shot.label));
  const setShots = (shots: MusicShot[]) => set({ shots });

  /** Runs one job at a time and always leaves the page usable. */
  const run = async <T>(busy: Exclude<MusicBusy, null>, step: string, work: () => Promise<T>): Promise<T> => {
    if (state.busy) throw new Error('Something is still running here. Wait until it is done, or stop it.');
    set({ busy, step, stopping: false, progress: 0, error: '', notice: '' });
    const task = deps.startTask(`Music video: ${step.replace(/…$/, '').toLowerCase()}`, () => set({ stopping: true }));
    const off = () => task.update({ progress: state.progress, message: state.step });
    listeners.add(off);
    try {
      const result = await work();
      listeners.delete(off);
      task.complete(state.notice || 'Done');
      return result;
    } catch (error) {
      listeners.delete(off);
      set({ error: messageOf(error) });
      task.fail(error);
      throw error;
    } finally { set({ busy: null, stopping: false, step: '' }); }
  };
  const idle = () => { if (state.busy) throw new Error('Wait until the running step is done, or stop it.'); };

  const actions = {
    /** Opens the work of last time when its song is in the open project. */
    restore: (studio: MusicStudio) => {
      if (openProject() !== loadedFor && !state.busy) {
        loadedFor = openProject();
        state = empty();
        restored = false;
        set({});
      }
      if (restored || state.songId) return;
      restored = true;
      try {
        const draft = JSON.parse(deps.drafts.read(loadedFor) ?? 'null') as Partial<MusicVideoState> | null;
        if (draft?.songId && Array.isArray(draft.shots) && Array.isArray(draft.sections) && Array.isArray(draft.lines) && studio.context.getState().mediaItems.some((item) => item.id === draft.songId)) set({ ...empty(), ...draft });
      } catch { /* an unreadable draft is left alone */ }
    },
    chooseSong: async (studio: MusicStudio, choice: string | MediaItem) => {
      idle();
      // A file that was added this moment is not in the project state yet, so it can be given whole.
      const song = typeof choice === 'string' ? studio.context.getState().mediaItems.find((item) => item.id === choice) : choice;
      if (!song || (song.type !== 'audio' && song.type !== 'video')) throw new Error('Choose a song from the Media Bin.');
      state = empty();
      set({ songId: song.id, songName: song.name.replace(/\.[a-z0-9]{2,4}$/i, ''), lyrics: song.musicInfo?.lyrics ?? '' });
      await run('song', 'Finding the beats and the sections…', async () => {
        const analysis = analyseSong(await deps.decode(song));
        set({ analysis, sections: analysis.sections });
        actions.timeLines();
      }).catch((error) => {
        // Nothing is chosen any more, so the same song can be chosen again.
        state = { ...empty(), error: state.error };
        set({});
        throw error;
      });
    },
    setLyrics: (lyrics: string) => { idle(); set({ lyrics }); },
    setWish: (wish: string) => set({ wish: wish.slice(0, 2000) }),
    setPace: (pace: Pace) => { idle(); set({ pace }); },
    /** The free times: those in the lyrics, or a guess. */
    timeLines: () => {
      if (!state.analysis) throw new Error('Choose a song first.');
      const raw = readLyrics(state.lyrics);
      set({ lines: linesFromFile(raw, state.analysis.seconds) ?? guessLines(raw, state.sections, state.analysis.seconds), heard: null });
    },
    hearLines: async (studio: MusicStudio) => {
      if (!state.analysis) throw new Error('Choose a song first.');
      const song = songOf(studio);
      await run('lyrics', 'Listening to the words…', async () => {
        const answer = await deps.hear(song, state.analysis!.seconds, (step) => set({ step }));
        const result = linesFromHeard(readLyrics(state.lyrics), answer.words, state.analysis!.seconds);
        const lines = answer.estimated ? result.lines.map((line) => ({ ...line, how: 'estimated' as const })) : result.lines;
        set({ lines, heard: { matched: result.matched, total: result.total }, ...(state.lyrics.trim() ? {} : { lyrics: lines.map((line) => line.text).join('\n') }), notice: `${result.matched} of ${result.total} words were found in the song.${result.matched < result.total * 0.6 ? ' That is not many: check the times by ear.' : ''}` });
      });
    },
    setLine: (id: string, change: { from?: number; to?: number }) => set({ lines: setLineTime(state.lines, id, change) }),
    tapLine: (id: string, at: number) => set({ lines: tapLine(state.lines, id, at) }),
    setSection: (id: string, change: { name?: string; energy?: number }) => set({ sections: state.sections.map((section) => (section.id === id ? { ...section, ...(change.name !== undefined ? { name: change.name.slice(0, 40) } : {}), ...(change.energy !== undefined ? { energy: Math.min(1, Math.max(0, change.energy)) } : {}) } : section)) }),
    joinSection: (id: string) => set({ sections: joinWithNext(state.sections, id) }),
    splitSection: (at: number) => { if (state.analysis) set({ sections: splitSection(state.sections, at, state.analysis.beats) }); },

    /** New cut points. Free. The texts of the shots go, so the page asks first when there are any. */
    cut: () => {
      idle();
      if (!state.analysis) throw new Error('Choose a song first.');
      setShots(cutShots(state.analysis, state.sections, state.pace));
    },
    requestsForPlan: (): number => Math.ceil((state.shots.length ? state.shots : state.analysis ? cutShots(state.analysis, state.sections, state.pace) : []).filter((shot) => !shot.prompt).length / SHOTS_PER_REQUEST),
    /** The text model writes every shot that has no text yet. What is there stays, so a stopped or failed plan goes on where it was. */
    plan: async (studio: MusicStudio) => {
      if (!state.analysis) throw new Error('Choose a song first.');
      const names = cast(studio);
      await run('plan', 'Planning the shots…', async () => {
        if (!state.shots.length) setShots(cutShots(state.analysis!, state.sections, state.pace));
        const open = state.shots.filter((shot) => !shot.prompt);
        if (!open.length) throw new Error('Every shot has a plan already. Clear a shot, or make new cut points, to plan again.');
        let done = 0;
        for (let i = 0; i < open.length && !state.stopping; i += SHOTS_PER_REQUEST) {
          const part = open.slice(i, i + SHOTS_PER_REQUEST);
          set({ step: `Planning the shots, ${i + 1} to ${i + part.length} of ${open.length}…`, progress: i / open.length });
          const reply = parseShotReply(await deps.ask(buildShotPrompt(state.shots, part, { songName: state.songName, wish: state.wish, cast: names, sections: state.sections, lines: state.lines, bpm: state.analysis!.bpm })), part, names);
          done += reply.size;
          // A shot the user wrote while the model was busy stays as the user wrote it.
          setShots(state.shots.map((shot) => (reply.has(shot.id) && !shot.prompt ? { ...shot, ...reply.get(shot.id)! } : shot)));
        }
        const left = state.shots.filter((shot) => !shot.prompt).length;
        set({ notice: `${plural(done, 'shot')} planned.${left ? ` ${plural(left, 'shot')} still without a plan: press the button again.` : ' Read them, change what you want, and approve them.'}` });
      });
    },
    editShot: (id: string, change: Partial<Pick<MusicShot, 'description' | 'prompt' | 'motion' | 'characters' | 'approved'>>) => {
      const words = change.description !== undefined || change.prompt !== undefined || change.motion !== undefined || change.characters !== undefined;
      setShots(state.shots.map((shot) => {
        if (shot.id !== id) return shot;
        const next = { ...shot, ...change, ...(words ? { edited: true, changed: true } : {}) };
        return { ...next, approved: next.approved && Boolean(next.prompt.trim()) };
      }));
    },
    approveAll: (approved = true) => setShots(state.shots.map((shot) => ({ ...shot, approved: approved && Boolean(shot.prompt.trim()) }))),
    joinShot: (id: string) => { idle(); setShots(joinShot(state.shots, id)); },
    splitShot: (id: string) => { idle(); if (state.analysis) { const next = splitShot(state.shots, id, state.analysis.beats); if (next === state.shots) throw new Error('This shot is too short to cut: there is no beat inside it.'); setShots(next); } },

    /** Writes the approved shots into the storyboard of the project. Shots that are there from before are brought up to date; other shots are not touched. */
    toStoryboard: (studio: MusicStudio, onlyChanged = false): number[] => {
      const approved = state.shots.filter((shot) => shot.approved && shot.prompt.trim() && !(onlyChanged && !shot.changed && boardShot(studio, shot)));
      if (!approved.length && onlyChanged) return [];
      if (!approved.length) throw new Error('Approve at least one shot first.');
      const now = projectShots(studio);
      let next = Math.max(0, ...now.map((shot) => shot.shot)) + 1;
      const firstScene = Math.max(0, ...now.map((shot) => shot.sceneNumber ?? 0)) + 1;
      const placed = new Map<string, { shot: number; label: string }>();
      const inScene = new Map<string, number>();
      const inputs = approved.map((shot) => {
        const old = boardShot(studio, shot);
        const section = sectionAt(state.sections, shot);
        const number = old?.shot ?? next++;
        const label = old?.shotLabel ?? `Song ${clock(shot.from)} ${section?.name ?? ''}`.trim();
        placed.set(shot.id, { shot: number, label });
        const count = (inScene.get(section?.id ?? '') ?? 0) + 1;
        inScene.set(section?.id ?? '', count);
        return {
          shot: number, shotLabel: label, prompt: shot.prompt, description: shot.description || shot.prompt.slice(0, 120), motionPrompt: shot.motion, characters: shot.characters,
          clipSeconds: Math.min(60, Math.max(1, Math.ceil(shot.to - shot.from))), audioPolicy: 'silent',
          ...(old ? {} : { sceneNumber: firstScene + Math.max(0, state.sections.findIndex((entry) => entry.id === section?.id)), sceneShotNumber: count }),
        };
      });
      studio.context.actions.setExtra('shotPrompts', upsertShots(now, inputs).shots);
      setShots(state.shots.map((shot) => (placed.has(shot.id) ? { ...shot, ...placed.get(shot.id)!, changed: false } : shot)));
      return [...placed.values()].map((entry) => entry.shot);
    },
    /** The approved shots that still need a picture, or a film. */
    waiting: (studio: MusicStudio, kind: 'image' | 'video'): MusicShot[] => state.shots.filter((shot) => {
      if (!shot.approved) return false;
      const board = boardShot(studio, shot);
      return kind === 'image' ? !board?.imageUrl : Boolean(board?.imageUrl) && !board?.videoUrl;
    }),
    /** Makes the pictures or the films through the storyboard, one after another. `agree` shows the model and the price; nothing is sent before it says yes. */
    generate: async (studio: MusicStudio, kind: 'image' | 'video', agree: (model: ShotModel, shots: MusicShot[]) => Promise<boolean>): Promise<{ made: number; failed: string[] }> => {
      idle();
      const list = actions.waiting(studio, kind);
      if (!list.length) throw new Error(kind === 'image' ? 'Every approved shot has a picture.' : 'No approved shot has a picture that still needs a film. Make the pictures first.');
      return run(kind === 'image' ? 'pictures' : 'videos', kind === 'image' ? 'Making the pictures…' : 'Making the films…', async () => {
        const models = await studio.tools.project_list_models({}) as Record<'image' | 'video', { selected: string; options: Array<{ id: string; label: string }> }>;
        const model = { kind, label: models[kind].options.find((option) => option.id === models[kind].selected)?.label ?? models[kind].selected };
        const problem = deps.spendProblem(list.length, models[kind].selected);
        if (problem) throw new Error(problem);
        if (!(await agree(model, list))) { set({ notice: 'Nothing was made and nothing was spent.' }); return { made: 0, failed: [] }; }
        // Shots that were changed in the storyboard itself keep that change.
        actions.toStoryboard(studio, true);
        const failed: string[] = [];
        let made = 0;
        let row = 0;
        for (const [i, { id }] of list.entries()) {
          if (state.stopping) break;
          const number = state.shots.find((shot) => shot.id === id)?.shot;
          if (number === undefined) continue;
          set({ step: `${kind === 'image' ? 'Picture' : 'Film'} ${i + 1} of ${list.length} (shot ${number})…`, progress: i / list.length });
          const tool = kind === 'image' ? 'project_generate_shot_images' : 'project_generate_shot_videos';
          let error = '';
          try {
            const answer = await studio.tools[tool]({ shots: [number] }) as { results?: Array<{ ok: boolean; error?: string }> };
            if (!answer.results?.[0]?.ok) error = answer.results?.[0]?.error || 'No result.';
          } catch (problemNow) { error = messageOf(problemNow); }
          if (error) { failed.push(`Shot ${number}: ${error}`); row += 1; if (row >= FAILURES_IN_A_ROW) break; } else { made += 1; row = 0; }
        }
        set({ notice: `${plural(made, kind === 'image' ? 'picture' : 'film')} made.${made + failed.length < list.length ? ` ${list.length - made - failed.length} not started.` : ''}`, error: failed.slice(0, 3).join(' ') });
        return { made, failed };
      });
    },

    /** Song, shots and lyrics as ordinary clips on free tracks. One change of the clips, so one undo takes it all away. */
    toTimeline: async (studio: MusicStudio, options: { at: number; lyrics: boolean }) => {
      if (!state.analysis) throw new Error('Choose a song first.');
      if (!state.shots.length && !(options.lyrics && state.lines.length)) throw new Error('There is nothing to put on the timeline yet.');
      return run('timeline', 'Building the timeline…', async () => {
        const song = songOf(studio);
        const seconds = state.analysis!.seconds;
        const fps = deps.fps();
        const files: Array<MusicShot & { file?: ShotFile }> = [];
        for (const shot of state.shots) {
          const board = boardShot(studio, shot);
          const url = board?.videoUrl || board?.imageUrl;
          if (!board || !url) { files.push(shot); continue; }
          const type = board.videoUrl ? 'video' as const : 'image' as const;
          let media = studio.context.getState().mediaItems.find((item) => item.url === url || item.sourceUrl === url);
          const length = type === 'video' ? (media?.duration && media.duration > 0 ? media.duration : await deps.videoSeconds(url)) : shot.to - shot.from;
          if (!media) {
            media = { id: `music-video-${deps.newId()}`, name: `Shot ${board.shot}: ${shot.description.slice(0, 30)}`, type, url, source: 'generated', generatedBy: 'Music Video', duration: length, ...(board.aiChange ? { aiChange: board.aiChange } : {}) };
            studio.context.actions.addMediaItem(media);
          }
          files.push({ ...shot, file: { mediaId: media.id, type, seconds: length } });
        }
        const now = studio.context.getState();
        const end = options.at + seconds;
        let tracks: TimelineTrack[] = now.timelineTracks;
        const track = (type: 'video' | 'audio', not: string[] = []): string => {
          const free = freeTrack(tracks.filter((entry) => !not.includes(entry.id)), now.timelineClips, type, options.at, end);
          if (free) return free.id;
          const made = { id: `track-${type}-${deps.newId()}`, name: `${type === 'video' ? 'V' : 'A'}${tracks.filter((entry) => entry.type === type).length + 1}`, type, isLocked: false, isMuted: false, isTargeted: false, isSolo: false } as TimelineTrack;
          tracks = [...tracks, made];
          return made.id;
        };
        const videoTrackId = track('video');
        const audioTrackId = track('audio');
        const film = videoClips(files, { mediaId: song.id, seconds }, { at: options.at, videoTrackId, audioTrackId, fps, makeId: () => `clip-${deps.newId()}` });
        const clips = [...film.clips];
        if (options.lyrics && state.lines.length) {
          const title = deps.titleMedia(`Lyrics: ${state.songName}`, seconds);
          studio.context.actions.addMediaItem(title);
          // The lyrics lie on the track above the pictures.
          const above = tracks.slice(tracks.findIndex((entry) => entry.id === videoTrackId) + 1).filter((entry) => entry.type === 'video');
          const free = freeTrack(above, now.timelineClips, 'video', options.at, end);
          const trackId = free?.id ?? track('video', tracks.map((entry) => entry.id));
          clips.push(...lyricClips(state.lines, { at: options.at, trackId, mediaId: title.id, songClipId: film.songClipId, fps, makeId: () => `clip-${deps.newId()}` }));
        }
        if (tracks !== now.timelineTracks) studio.context.actions.setTimelineTracks(tracks);
        studio.context.actions.setTimelineClips([...studio.context.getState().timelineClips, ...clips]);
        const notes = [film.missing && `${plural(film.missing, 'shot')} without a picture left empty`, film.slowed && `${plural(film.slowed, 'film')} slowed down to fill the time`, film.short && `${plural(film.short, 'film')} too short for the whole shot`].filter(Boolean);
        set({ notice: `The music video is on the timeline.${notes.length ? ` ${notes.join('; ')}.` : ''}` });
        return { clips: clips.length, missing: film.missing, slowed: film.slowed, short: film.short };
      });
    },
    stop: () => { if (state.busy) set({ stopping: true }); },
    close: () => { idle(); state = empty(); set({}); deps.drafts.write(''); },
  };

  return { getState: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, actions, boardShot, cast };
};
export type MusicVideoStore = ReturnType<typeof createMusicVideoStore>;
