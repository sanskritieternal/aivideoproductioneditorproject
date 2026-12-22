/**
 * MCP tools: the Music Video page. They work on the same store as the page, so the user sees each step there. Listening to the words and planning can
 * cost credits and need confirm. Pictures and films are made with project_generate_shot_images and project_generate_shot_videos, which ask too.
 */
import type { MusicStudio, MusicVideoStore } from '../../musicVideo/musicVideoStore.ts';
import { PACES, sectionAt, type Pace } from '../../musicVideo/shotPlan.ts';
import { strengthOf } from '../../musicVideo/songSections.ts';
import { guardPaidTools } from '../paidGuard.ts';
import { createServiceLoader } from '../serviceLoader.ts';
import { numArg, registerStudioToolModule, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';

export const musicVideoServices = createServiceLoader<{ store: () => MusicVideoStore }>(async () => ({ store: (await import('../../musicVideo/musicVideoApp.ts')).musicVideoStore }));

const open = async (ctx: StudioToolContext): Promise<{ store: MusicVideoStore; studio: MusicStudio }> => {
  const store = (await musicVideoServices.get()).store();
  const studio = { context: ctx, tools: {} };
  store.actions.restore(studio);
  return { store, studio };
};
const round = (value: number) => Math.round(value * 100) / 100;
const describe = (store: MusicVideoStore, studio: MusicStudio) => {
  const state = store.getState();
  return {
    song: state.songId ? { mediaId: state.songId, name: state.songName, seconds: state.analysis && round(state.analysis.seconds), bpm: state.analysis?.bpm ?? null, beatFound: state.analysis?.beatFound ?? false } : null,
    busy: state.busy, step: state.step, error: state.error, notice: state.notice, wish: state.wish, pace: state.pace,
    sections: state.sections.map((section) => ({ id: section.id, name: section.name, from: round(section.from), to: round(section.to), music: strengthOf(section.energy), soundsLike: section.group })),
    lyrics: state.lines.map((line) => ({ id: line.id, text: line.text, from: round(line.from), to: round(line.to), timing: line.how })), wordsFound: state.heard,
    shots: state.shots.map((shot) => { const board = store.boardShot(studio, shot); return { id: shot.id, from: round(shot.from), to: round(shot.to), section: sectionAt(state.sections, shot)?.name, description: shot.description, prompt: shot.prompt, motion: shot.motion, characters: shot.characters, approved: shot.approved, storyboardShot: board?.shot ?? null, hasPicture: Boolean(board?.imageUrl), hasFilm: Boolean(board?.videoUrl) }; }),
  };
};
const text = (args: Record<string, unknown>, key: string): string | undefined => (typeof args[key] === 'string' ? args[key] as string : undefined);

export const MUSIC_VIDEO_TOOL_MODULE: StudioToolModule = guardPaidTools({
  id: 'music-video',
  label: 'Music Video',
  tools: [
    { name: 'music_video_get', description: 'Read the music video that is being made: song, beats a minute, sections, lyric lines with their times, and the planned shots. Free.', parameters: { type: 'object', properties: {} }, handler: async (_args, ctx) => { const { store, studio } = await open(ctx); return describe(store, studio); } },
    {
      name: 'music_video_analyse',
      description: 'Start a music video with a song from the Media Bin: finds the beats and the sections on this computer. Replaces the music video that is on the page. Lyrics may have headings like [Chorus] and LRC times like [00:12.30]. Free.',
      writes: true,
      parameters: { type: 'object', properties: { mediaId: { type: 'string', description: 'Id of the song (see media_list_bin).' }, lyrics: { type: 'string', description: 'The lyrics, one line for each sung line, in any script.' }, wish: { type: 'string', description: 'Story, place and look the user wants.' }, pace: { type: 'string', enum: Object.keys(PACES), description: 'How fast it cuts (default normal).' } }, required: ['mediaId'] },
      handler: async (args, ctx) => {
        const { store, studio } = await open(ctx);
        await store.actions.chooseSong(studio, text(args, 'mediaId') ?? '');
        if (text(args, 'lyrics') !== undefined) { store.actions.setLyrics(text(args, 'lyrics')!); store.actions.timeLines(); }
        if (text(args, 'wish') !== undefined) store.actions.setWish(text(args, 'wish')!);
        if (args.pace !== undefined) { if (!(String(args.pace) in PACES)) throw new Error(`pace must be ${Object.keys(PACES).join(', ')}.`); store.actions.setPace(args.pace as Pace); }
        store.actions.cut();
        return describe(store, studio);
      },
    },
    {
      name: 'music_video_time_lyrics',
      description: 'Find when each lyric line is sung: sends the song to the transcription service chosen in Settings and lays the written lyrics on the heard words. Without written lyrics the heard words become the lines. Not needed when the lyrics have LRC times.',
      cost: 'paid', writes: true, parameters: { type: 'object', properties: {} },
      handler: async (_args, ctx) => { const { store, studio } = await open(ctx); await store.actions.hearLines(studio); const state = describe(store, studio); return { wordsFound: state.wordsFound, notice: state.notice, lyrics: state.lyrics }; },
    },
    {
      name: 'music_video_plan',
      description: 'Let the text model of Settings write the picture and the movement of every shot that has none yet (one request for 24 shots). Nothing is generated. The user should read and approve the shots.',
      cost: 'paid', writes: true, parameters: { type: 'object', properties: {} },
      handler: async (_args, ctx) => { const { store, studio } = await open(ctx); await store.actions.plan(studio); const state = describe(store, studio); return { notice: state.notice, shots: state.shots }; },
    },
    {
      name: 'music_video_edit',
      description: 'Change one shot, one lyric line or one section, or approve shots. Free.',
      writes: true,
      parameters: {
        type: 'object',
        properties: {
          shotId: { type: 'string' }, description: { type: 'string' }, prompt: { type: 'string' }, motion: { type: 'string' }, approved: { type: 'boolean', description: 'With shotId: this shot. Without it: every shot that has a prompt.' }, cut: { type: 'string', enum: ['join-next', 'split'], description: 'With shotId: join it with the next shot, or split it on a beat.' },
          lineId: { type: 'string' }, from: { type: 'number', description: 'With lineId: seconds in the song.' }, to: { type: 'number' },
          sectionId: { type: 'string' }, name: { type: 'string', description: 'With sectionId: its new name.' },
        },
      },
      handler: async (args, ctx) => {
        const { store, studio } = await open(ctx);
        const state = store.getState();
        const shotId = text(args, 'shotId');
        const lineId = text(args, 'lineId');
        const sectionId = text(args, 'sectionId');
        if (shotId && !state.shots.some((shot) => shot.id === shotId)) throw new Error('Unknown shotId (see music_video_get).');
        if (lineId && !state.lines.some((line) => line.id === lineId)) throw new Error('Unknown lineId (see music_video_get).');
        if (sectionId && !state.sections.some((section) => section.id === sectionId)) throw new Error('Unknown sectionId (see music_video_get).');
        if (shotId) {
          const change = Object.fromEntries(['description', 'prompt', 'motion'].filter((key) => text(args, key) !== undefined).map((key) => [key, text(args, key)]));
          if (Object.keys(change).length) store.actions.editShot(shotId, change);
          if (args.cut === 'join-next') store.actions.joinShot(shotId); else if (args.cut === 'split') store.actions.splitShot(shotId);
          if (typeof args.approved === 'boolean') store.actions.editShot(shotId, { approved: args.approved });
        } else if (typeof args.approved === 'boolean') store.actions.approveAll(args.approved);
        if (lineId) store.actions.setLine(lineId, { ...(typeof args.from === 'number' ? { from: numArg(args, 'from') } : {}), ...(typeof args.to === 'number' ? { to: numArg(args, 'to') } : {}) });
        if (sectionId && text(args, 'name') !== undefined) store.actions.setSection(sectionId, { name: text(args, 'name') });
        return describe(store, studio);
      },
    },
    {
      name: 'music_video_to_storyboard',
      description: 'Write the approved shots into the storyboard of the project (new shots after the last one; other shots are not touched). Then make them with project_generate_shot_images and project_generate_shot_videos. Free.',
      writes: true, parameters: { type: 'object', properties: {} },
      handler: async (_args, ctx) => { const { store, studio } = await open(ctx); return { shots: store.actions.toStoryboard(studio), next: 'Tell the user the price, then call project_generate_shot_images for these shots, then project_generate_shot_videos, then music_video_to_timeline.' }; },
    },
    {
      name: 'music_video_to_timeline',
      description: 'Lay the song, the made shots (cut on the beat, without their own sound) and the timed lyrics on free tracks of the timeline, as ordinary clips. One undo step. Shots without a picture stay empty. Free.',
      writes: true, parameters: { type: 'object', properties: { startTime: { type: 'number', description: 'Where it starts (default: the playhead).' }, lyrics: { type: 'boolean', description: 'Draw the lyrics (default true).' } } },
      handler: async (args, ctx) => { const { store, studio } = await open(ctx); const placed = await store.actions.toTimeline(studio, { at: Math.max(0, numArg(args, 'startTime', ctx.getState().playheadPosition)), lyrics: args.lyrics !== false }); return { ...placed, notice: store.getState().notice }; },
    },
  ],
});

registerStudioToolModule(MUSIC_VIDEO_TOOL_MODULE);
